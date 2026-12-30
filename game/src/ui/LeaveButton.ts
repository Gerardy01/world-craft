import './hudButton.css';
import './leaveButton.css';

const ICON = '<path d="M12 3 2 12h3v9h5v-6h4v6h5v-9h3z"/>';

/** Button to go back to the home screen (top left). */
export class LeaveButton {
  private readonly button = document.createElement('button');

  constructor(onLeave: () => void, parent: HTMLElement = document.body) {
    this.button.type = 'button';
    this.button.className = 'hud-button leave-button';
    this.button.ariaLabel = 'Leave world';
    this.button.innerHTML = `<svg viewBox="0 0 24 24">${ICON}</svg>`;
    this.button.addEventListener('click', onLeave);
    parent.append(this.button);
  }

  destroy(): void {
    this.button.remove();
  }
}
