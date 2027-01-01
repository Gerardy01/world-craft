import './hudButton.css';
import './fullscreenButton.css';

const ICON = '<path d="M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z"/>';

const INSTALL_HINT =
  'This browser can\'t go fullscreen from a button. Use Share → "Add to Home Screen", then open the game from that icon.';

/** TypeScript leaves `lock` out, as not every browser has it. */
type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

/** Fullscreen button, plus its key: F. */
export class FullscreenButton {
  private readonly root = document.createElement('div');
  private readonly hint = document.createElement('div');
  private readonly listeners = new AbortController();

  constructor(parent: HTMLElement = document.body) {
    this.root.className = 'fullscreen-control';
    // Opened from the home screen there is no browser bar left to hide.
    if (isInstalled()) this.root.hidden = true;
    else this.root.append(this.createButton());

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
    const change = document.fullscreenElement ? document.exitFullscreen() : enterFullscreen();
    change.catch((error: unknown) => console.warn('Could not change fullscreen mode', error));
  }
}

async function enterFullscreen(): Promise<void> {
  // The whole page, not just the canvas, so the on-screen buttons stay visible.
  await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  // Turns phones on their side, until fullscreen ends. Computers and some browsers can't, which is fine.
  const orientation = screen.orientation as LockableOrientation | undefined;
  await orientation?.lock?.('landscape').catch(() => {});
}

function isInstalled(): boolean {
  // `display-mode: fullscreen` also matches the button's fullscreen, hence the second check.
  return (
    matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches &&
    !document.fullscreenElement
  );
}
