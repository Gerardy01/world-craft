import './connectionNotice.css';

/** Tells that the connection is lost, for as long as it is. */
export class ConnectionNotice {
  private readonly root = document.createElement('div');

  constructor(parent: HTMLElement = document.body) {
    this.root.className = 'connection-notice';
    this.root.role = 'status';
    this.root.textContent = 'Connection lost. Reconnecting…';
    this.root.hidden = true;
    parent.append(this.root);
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
  }

  destroy(): void {
    this.root.remove();
  }
}
