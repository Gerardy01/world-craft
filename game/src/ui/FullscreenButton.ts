import './hudButton.css';
import './fullscreenButton.css';

const ICON = '<path d="M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z"/>';

const INSTALL_HINT =
  'This browser can\'t go fullscreen from a button. Use Share → "Add to Home Screen", then open the game from that icon.';

/** Fullscreen button (top right), plus its key: F. */
export class FullscreenButton {
  private readonly root = document.createElement('div');
  private readonly hint = document.createElement('div');
  private readonly listeners = new AbortController();

  constructor(parent: HTMLElement = document.body) {
    this.root.className = 'fullscreen-control';
    // Opened from the home screen there is no browser bar left to hide.
    if (!isInstalled()) this.root.append(this.createButton());

    this.hint.className = 'fullscreen-hint';
    this.hint.textContent = INSTALL_HINT;
    this.hint.hidden = true;
    this.root.append(this.hint);
    parent.append(this.root);

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        if (e.key.toLowerCase() === 'f') this.toggle();
      },
      { signal: this.listeners.signal },
    );
  }

  destroy(): void {
    this.listeners.abort();
    this.root.remove();
  }

  private createButton(): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hud-button';
    button.ariaLabel = 'Fullscreen';
    button.innerHTML = `<svg viewBox="0 0 24 24">${ICON}</svg>`;
    button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      button.blur();
      this.toggle();
    });
    return button;
  }

  private toggle(): void {
    if (!document.fullscreenEnabled) {
      this.hint.hidden = !this.hint.hidden;
      return;
    }
    // The whole page, not just the canvas, so the on-screen buttons stay visible.
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    change.catch((error: unknown) => console.warn('Could not change fullscreen mode', error));
  }
}

function isInstalled(): boolean {
  // `display-mode: fullscreen` also matches the button's fullscreen, hence the second check.
  return (
    matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches &&
    !document.fullscreenElement
  );
}
